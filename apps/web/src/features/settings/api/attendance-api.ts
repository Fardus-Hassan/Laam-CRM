import type {
  AttendanceConnectionInfo,
  AttendanceDailyRow,
  AttendanceDevice,
  AttendanceEmployee,
  AttendancePeriodSummary,
  AttendancePolicy,
  AttendancePunch,
  CreateAttendanceDevicePayload,
  CreateAttendanceEmployeePayload,
  SimulateAttendancePunchPayload,
  UpdateAttendanceDevicePayload,
  UpdateAttendanceEmployeePayload,
  UpdateAttendancePolicyPayload,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';

const base = '/crm/attendance';

function rangeQuery(from: string, to: string, employeeId?: string) {
  const q = new URLSearchParams({ from, to });
  if (employeeId) q.set('employeeId', employeeId);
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
  listDaily: (from: string, to: string, employeeId?: string) =>
    apiRequest<AttendanceDailyRow[]>(
      `${base}/daily${rangeQuery(from, to, employeeId)}`,
    ),
  summary: (from: string, to: string, employeeId?: string) =>
    apiRequest<AttendancePeriodSummary>(
      `${base}/summary${rangeQuery(from, to, employeeId)}`,
    ),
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
  listPunches: (params?: { limit?: number; deviceId?: string }) => {
    const q = new URLSearchParams();
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.deviceId) q.set('deviceId', params.deviceId);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiRequest<AttendancePunch[]>(`${base}/punches${suffix}`);
  },
};
