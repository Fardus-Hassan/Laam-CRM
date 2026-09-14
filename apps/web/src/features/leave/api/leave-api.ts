import type {
  BulkReviewLeaveRequestsPayload,
  CreateLeaveRequestPayload,
  CreateLeaveTypePayload,
  CreateOrgHolidayPayload,
  LeaveActivity,
  LeaveBalance,
  LeaveCalendarItem,
  LeaveRequest,
  LeaveType,
  OrgHoliday,
  ReviewLeaveRequestPayload,
  UpdateLeaveTypePayload,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';

const base = '/crm/leave';

export const leaveApi = {
  listTypes: () => apiRequest<LeaveType[]>(`${base}/types`),
  createType: (payload: CreateLeaveTypePayload) =>
    apiRequest<LeaveType>(`${base}/types`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateType: (id: string, payload: UpdateLeaveTypePayload) =>
    apiRequest<LeaveType>(`${base}/types/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  listBalances: (opts?: { employeeId?: string; year?: number }) => {
    const q = new URLSearchParams();
    if (opts?.employeeId) q.set('employeeId', opts.employeeId);
    if (opts?.year) q.set('year', String(opts.year));
    const qs = q.toString();
    return apiRequest<LeaveBalance[]>(`${base}/balances${qs ? `?${qs}` : ''}`);
  },
  updateBalanceEntitlement: (
    id: string,
    payload: { entitledDays: number },
  ) =>
    apiRequest<LeaveBalance>(`${base}/balances/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  myBalances: () => apiRequest<LeaveBalance[]>(`${base}/me/balances`),
  listRequests: (opts?: { status?: string; employeeId?: string }) => {
    const q = new URLSearchParams();
    if (opts?.status) q.set('status', opts.status);
    if (opts?.employeeId) q.set('employeeId', opts.employeeId);
    const qs = q.toString();
    return apiRequest<LeaveRequest[]>(`${base}/requests${qs ? `?${qs}` : ''}`);
  },
  exportRequestsCsv: async (opts?: { status?: string; employeeId?: string }) => {
    const rows = await leaveApi.listRequests(opts);
    const header =
      'id,employee,devicePin,leaveType,fromDate,toDate,dayPart,days,status,reason,reviewNote,createdAt';
    const esc = (v: string | number | null | undefined) => {
      const raw = v == null ? '' : String(v);
      return /[",\n]/.test(raw) ? `"${raw.replaceAll('"', '""')}"` : raw;
    };
    return `${[
      header,
      ...rows.map((r) =>
        [
          r.id,
          r.employeeName,
          r.devicePin,
          r.leaveTypeName,
          r.fromDate,
          r.toDate,
          r.dayPart,
          r.days,
          r.status,
          r.reason,
          r.reviewNote,
          r.createdAt,
        ]
          .map(esc)
          .join(','),
      ),
    ].join('\n')}\n`;
  },
  myRequests: () => apiRequest<LeaveRequest[]>(`${base}/me/requests`),
  createMyRequest: (payload: CreateLeaveRequestPayload) =>
    apiRequest<LeaveRequest>(`${base}/me/requests`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createForEmployee: (
    payload: CreateLeaveRequestPayload & { employeeId: string },
  ) =>
    apiRequest<LeaveRequest>(`${base}/requests`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  cancelMyRequest: (id: string) =>
    apiRequest<LeaveRequest>(`${base}/me/requests/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  approve: (id: string, payload: ReviewLeaveRequestPayload = {}) =>
    apiRequest<LeaveRequest>(`${base}/requests/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  reject: (id: string, payload: ReviewLeaveRequestPayload = {}) =>
    apiRequest<LeaveRequest>(`${base}/requests/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  revoke: (id: string, payload: ReviewLeaveRequestPayload = {}) =>
    apiRequest<LeaveRequest>(`${base}/requests/${id}/revoke`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  bulkReview: (payload: BulkReviewLeaveRequestsPayload) =>
    apiRequest<{ ok: number; failed: Array<{ id: string; error: string }> }>(
      `${base}/requests/bulk-review`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  uploadAttachment: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiRequest<{ key: string; url: string; name: string }>(
      `${base}/attachments`,
      {
        method: 'POST',
        body: form,
        json: false,
      },
    );
  },
  listHolidays: (from?: string, to?: string) => {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const qs = q.toString();
    return apiRequest<OrgHoliday[]>(`${base}/holidays${qs ? `?${qs}` : ''}`);
  },
  createHoliday: (payload: CreateOrgHolidayPayload) =>
    apiRequest<OrgHoliday>(`${base}/holidays`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteHoliday: (id: string) =>
    apiRequest<void>(`${base}/holidays/${id}`, { method: 'DELETE' }),
  calendar: (
    from: string,
    to: string,
    opts?: { employeeId?: string; leaveTypeId?: string },
  ) => {
    const q = new URLSearchParams({ from, to });
    if (opts?.employeeId) q.set('employeeId', opts.employeeId);
    if (opts?.leaveTypeId) q.set('leaveTypeId', opts.leaveTypeId);
    return apiRequest<LeaveCalendarItem[]>(`${base}/calendar?${q}`);
  },
  myCalendar: (from: string, to: string, leaveTypeId?: string) => {
    const q = new URLSearchParams({ from, to });
    if (leaveTypeId) q.set('leaveTypeId', leaveTypeId);
    return apiRequest<LeaveCalendarItem[]>(`${base}/me/calendar?${q}`);
  },
  listActivities: (opts?: { leaveRequestId?: string; take?: number }) => {
    const q = new URLSearchParams();
    if (opts?.leaveRequestId) q.set('leaveRequestId', opts.leaveRequestId);
    if (opts?.take) q.set('take', String(opts.take));
    const qs = q.toString();
    return apiRequest<LeaveActivity[]>(
      `${base}/activities${qs ? `?${qs}` : ''}`,
    );
  },
};
