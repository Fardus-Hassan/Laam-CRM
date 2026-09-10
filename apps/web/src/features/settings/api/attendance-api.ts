import type {
  AttendanceConnectionInfo,
  AttendanceCorrectionRequest,
  AttendanceDailyRow,
  AttendanceDevice,
  AttendanceEmployee,
  AttendancePeriodSummary,
  AttendancePolicy,
  AttendancePunch,
  AttendanceTodayAlerts,
  CreateAttendanceCorrectionRequestPayload,
  CreateAttendanceDevicePayload,
  CreateAttendanceEmployeePayload,
  CreateManualAttendancePunchPayload,
  ReviewAttendanceCorrectionRequestPayload,
  SimulateAttendancePunchPayload,
  UpdateAttendanceDevicePayload,
  UpdateAttendanceEmployeePayload,
  UpdateAttendancePolicyPayload,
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
  listEmployees: () => apiRequest<AttendanceEmployee[]>(`${base}/employees`),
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
