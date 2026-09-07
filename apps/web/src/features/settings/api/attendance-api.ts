import type {
  AttendanceConnectionInfo,
  AttendanceDevice,
  AttendanceEmployee,
  AttendancePunch,
  CreateAttendanceDevicePayload,
  CreateAttendanceEmployeePayload,
  SimulateAttendancePunchPayload,
  UpdateAttendanceDevicePayload,
  UpdateAttendanceEmployeePayload,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';

const base = '/crm/attendance';

export const attendanceApi = {
  connection: () => apiRequest<AttendanceConnectionInfo>(`${base}/connection`),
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
