import type {
  AttendanceConnectionInfo,
  AttendanceCorrectionRequest,
  AttendanceDailyRow,
  AttendanceDevice,
  AttendanceEmployee,
  AttendanceEmployeeCounts,
  AttendancePeriodSummary,
  AttendancePolicy,
  AttendancePunch,
  AttendanceTodayAlerts,
  CreateAttendanceCorrectionRequestPayload,
  CreateAttendanceDevicePayload,
  CreateAttendanceEmployeePayload,
  CreateHrOrgOptionPayload,
  CreateManualAttendancePunchPayload,
  HrOrgOption,
  HrOrgOptionKind,
  ListAttendanceEmployeesQuery,
  AttendanceEmployeeListResult,
  ReviewAttendanceCorrectionRequestPayload,
  SimulateAttendancePunchPayload,
  UpdateAttendanceDevicePayload,
  UpdateAttendanceEmployeePayload,
  UpdateAttendancePolicyPayload,
  UpdateHrOrgOptionPayload,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';

const base = '/crm/attendance';

function rangeQuery(
  from: string,
  to: string,
  filters?: {
    employeeId?: string;
    teamId?: string;
    customRoleId?: string;
  },
) {
  const q = new URLSearchParams({ from, to });
  if (filters?.employeeId) q.set('employeeId', filters.employeeId);
  if (filters?.teamId) q.set('teamId', filters.teamId);
  if (filters?.customRoleId) q.set('customRoleId', filters.customRoleId);
  return `?${q.toString()}`;
}

function employeeListQuery(filters?: ListAttendanceEmployeesQuery) {
  if (!filters) return '';
  const q = new URLSearchParams();
  if (filters.q?.trim()) q.set('q', filters.q.trim());
  if (filters.status && filters.status !== 'all') q.set('status', filters.status);
  if (filters.department?.trim()) q.set('department', filters.department.trim());
  if (filters.designation?.trim()) {
    q.set('designation', filters.designation.trim());
  }
  if (filters.crmAccess && filters.crmAccess !== 'all') {
    q.set('crmAccess', filters.crmAccess);
  }
  if (filters.page != null) q.set('page', String(filters.page));
  if (filters.pageSize != null) q.set('pageSize', String(filters.pageSize));
  if (filters.sortBy) q.set('sortBy', filters.sortBy);
  if (filters.sortDir) q.set('sortDir', filters.sortDir);
  const suffix = q.toString();
  return suffix ? `?${suffix}` : '';
}

export const attendanceApi = {
  connection: () => apiRequest<AttendanceConnectionInfo>(`${base}/connection`),
  getPolicy: () => apiRequest<AttendancePolicy>(`${base}/policy`),
  savePolicy: (payload: UpdateAttendancePolicyPayload) =>
    apiRequest<AttendancePolicy>(`${base}/policy`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  listDaily: (
    from: string,
    to: string,
    filters?: {
      employeeId?: string;
      teamId?: string;
      customRoleId?: string;
    },
  ) =>
    apiRequest<AttendanceDailyRow[]>(
      `${base}/daily${rangeQuery(from, to, filters)}`,
    ),
  summary: (
    from: string,
    to: string,
    filters?: {
      employeeId?: string;
      teamId?: string;
      customRoleId?: string;
    },
  ) =>
    apiRequest<AttendancePeriodSummary>(
      `${base}/summary${rangeQuery(from, to, filters)}`,
    ),
  todayAlerts: () =>
    apiRequest<AttendanceTodayAlerts>(`${base}/alerts/today`),
  myDaily: (from: string, to: string) =>
    apiRequest<AttendanceDailyRow[]>(`${base}/me/daily${rangeQuery(from, to)}`),
  mySummary: (from: string, to: string) =>
    apiRequest<AttendancePeriodSummary>(
      `${base}/me/summary${rangeQuery(from, to)}`,
    ),
  myProfile: () =>
    apiRequest<{ linked: boolean; employee: AttendanceEmployee | null }>(
      `${base}/me/profile`,
    ),
  listDevices: () => apiRequest<AttendanceDevice[]>(`${base}/devices`),
  createDevice: (payload: CreateAttendanceDevicePayload) =>
    apiRequest<AttendanceDevice>(`${base}/devices`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateDevice: (id: string, payload: UpdateAttendanceDevicePayload) =>
    apiRequest<AttendanceDevice>(`${base}/devices/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteDevice: (id: string) =>
    apiRequest<{ ok: boolean }>(`${base}/devices/${id}`, { method: 'DELETE' }),
  simulatePunch: (id: string, payload: SimulateAttendancePunchPayload) =>
    apiRequest<AttendancePunch>(`${base}/devices/${id}/simulate-punch`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createManualPunch: (payload: CreateManualAttendancePunchPayload) =>
    apiRequest<AttendancePunch>(`${base}/punches/manual`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deletePunch: (id: string) =>
    apiRequest<{ ok: boolean }>(`${base}/punches/${id}`, { method: 'DELETE' }),
  myCorrectionRequests: () =>
    apiRequest<AttendanceCorrectionRequest[]>(
      `${base}/me/correction-requests`,
    ),
  createCorrectionRequest: (payload: CreateAttendanceCorrectionRequestPayload) =>
    apiRequest<AttendanceCorrectionRequest>(`${base}/me/correction-requests`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listCorrectionRequests: (status?: string) => {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<AttendanceCorrectionRequest[]>(
      `${base}/correction-requests${q}`,
    );
  },
  approveCorrectionRequest: (
    id: string,
    payload?: ReviewAttendanceCorrectionRequestPayload,
  ) =>
    apiRequest<AttendanceCorrectionRequest>(
      `${base}/correction-requests/${id}/approve`,
      {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      },
    ),
  rejectCorrectionRequest: (
    id: string,
    payload?: ReviewAttendanceCorrectionRequestPayload,
  ) =>
    apiRequest<AttendanceCorrectionRequest>(
      `${base}/correction-requests/${id}/reject`,
      {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      },
    ),
  listEmployees: (filters?: ListAttendanceEmployeesQuery) =>
    apiRequest<AttendanceEmployee[]>(
      `${base}/employees${employeeListQuery(
        filters
          ? {
              ...filters,
              // Omit page params so API returns the classic array shape.
              page: undefined,
              pageSize: undefined,
            }
          : undefined,
      )}`,
    ),
  listEmployeesPaged: (filters?: ListAttendanceEmployeesQuery) =>
    apiRequest<AttendanceEmployeeListResult>(
      `${base}/employees${employeeListQuery({
        page: 1,
        pageSize: 25,
        ...filters,
      })}`,
    ),
  employeeCounts: () =>
    apiRequest<AttendanceEmployeeCounts>(`${base}/employees/counts`),
  syncEmployeesFromUsers: () =>
    apiRequest<{
      created: number;
      alreadyLinked: number;
      linkedByEmail?: number;
    }>(`${base}/employees/sync-from-users`, { method: 'POST' }),
  listHrOptions: (kind?: HrOrgOptionKind, includeInactive = false) => {
    const q = new URLSearchParams();
    if (kind) q.set('kind', kind);
    if (includeInactive) q.set('includeInactive', '1');
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiRequest<HrOrgOption[]>(`${base}/hr-options${suffix}`);
  },
  createHrOption: (payload: CreateHrOrgOptionPayload) =>
    apiRequest<HrOrgOption>(`${base}/hr-options`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateHrOption: (id: string, payload: UpdateHrOrgOptionPayload) =>
    apiRequest<HrOrgOption>(`${base}/hr-options/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteHrOption: (id: string) =>
    apiRequest<{ ok: boolean }>(`${base}/hr-options/${id}`, {
      method: 'DELETE',
    }),
  createEmployee: (payload: CreateAttendanceEmployeePayload) =>
    apiRequest<AttendanceEmployee>(`${base}/employees`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateEmployee: (id: string, payload: UpdateAttendanceEmployeePayload) =>
    apiRequest<AttendanceEmployee>(`${base}/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteEmployee: (id: string) =>
    apiRequest<{ ok: boolean }>(`${base}/employees/${id}`, { method: 'DELETE' }),
  uploadEmployeePhoto: (id: string, file: File) => {
    const body = new FormData();
    body.append('file', file);
    return apiRequest<AttendanceEmployee>(`${base}/employees/${id}/photo`, {
      method: 'POST',
      body,
      json: false,
    });
  },
  listPunches: (params?: {
    limit?: number;
    deviceId?: string;
    manualOnly?: boolean;
  }) => {
    const q = new URLSearchParams();
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.deviceId) q.set('deviceId', params.deviceId);
    if (params?.manualOnly) q.set('manualOnly', '1');
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiRequest<AttendancePunch[]>(`${base}/punches${suffix}`);
  },
};
