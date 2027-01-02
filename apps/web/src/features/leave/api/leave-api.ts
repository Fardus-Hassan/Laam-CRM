import type {
  AdjustLeaveWithoutPayPayload,
  BulkReviewLeaveRequestsPayload,
  CreateLeaveRequestPayload,
  UpdateLeaveRequestPayload,
  CreateLeaveTypePayload,
  CreateOrgHolidayPayload,
  LeaveActivity,
  LeaveActivityListResult,
  LeaveApplicationContext,
  LeaveDayOptionsResult,
  LeaveBalance,
  LeaveBalanceListResult,
  LeaveCalendarItem,
  LeaveInboxQueue,
  LeaveOffToday,
  LeaveRequest,
  LeaveRequestListResult,
  ListLeaveActivitiesQuery,
  ListLeaveBalancesQuery,
  ListLeaveRequestsQuery,
  LeaveType,
  OrgHoliday,
  PreviewLeaveDaysPayload,
  PreviewLeaveDaysResult,
  ReviewLeaveRequestPayload,
  UpdateLeaveTypePayload,
  UpdateOrgHolidayPayload,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';
import { formatDate, formatDateTime } from '@/lib/format';
import { coercePagedResult } from '@/lib/api/paged-result';

const base = '/crm/leave';

function requestsQuery(opts: ListLeaveRequestsQuery = {}): string {
  const q = new URLSearchParams();
  if (opts.status && opts.status !== 'all') q.set('status', opts.status);
  if (opts.employeeId) q.set('employeeId', opts.employeeId);
  if (opts.q?.trim()) q.set('q', opts.q.trim());
  if (opts.from) q.set('from', opts.from);
  if (opts.to) q.set('to', opts.to);
  if (opts.page != null) q.set('page', String(opts.page));
  if (opts.pageSize != null) q.set('pageSize', String(opts.pageSize));
  const qs = q.toString();
  return qs ? `?${qs}` : '';
}

function balancesQuery(opts: ListLeaveBalancesQuery = {}): string {
  const q = new URLSearchParams();
  if (opts.employeeId) q.set('employeeId', opts.employeeId);
  if (opts.year != null) q.set('year', String(opts.year));
  if (opts.q?.trim()) q.set('q', opts.q.trim());
  if (opts.page != null) q.set('page', String(opts.page));
  if (opts.pageSize != null) q.set('pageSize', String(opts.pageSize));
  const qs = q.toString();
  return qs ? `?${qs}` : '';
}

function activitiesQuery(opts: ListLeaveActivitiesQuery = {}): string {
  const q = new URLSearchParams();
  if (opts.leaveRequestId) q.set('leaveRequestId', opts.leaveRequestId);
  if (opts.page != null) q.set('page', String(opts.page));
  if (opts.pageSize != null) q.set('pageSize', String(opts.pageSize));
  const qs = q.toString();
  return qs ? `?${qs}` : '';
}

export const leaveApi = {
  listTypes: (opts?: { audience?: 'employee' | 'hr' }) => {
    const q = new URLSearchParams();
    if (opts?.audience) q.set('audience', opts.audience);
    const qs = q.toString();
    return apiRequest<LeaveType[]>(`${base}/types${qs ? `?${qs}` : ''}`);
  },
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
  deleteType: (id: string) =>
    apiRequest<{ ok: boolean }>(`${base}/types/${id}`, { method: 'DELETE' }),
  getLwpSettings: () =>
    apiRequest<{ lwpDeductionBase: 'basic' | 'gross' }>(`${base}/lwp-settings`),
  updateLwpSettings: (payload: { lwpDeductionBase: 'basic' | 'gross' }) =>
    apiRequest<{ lwpDeductionBase: 'basic' | 'gross' }>(`${base}/lwp-settings`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  estimateLwpCut: (employeeId: string, days: number) =>
    apiRequest<{
      unpaidDays: number;
      basis: 'basic' | 'gross';
      basicBdt: number;
      allowancesBdt: number;
      expectedWorkingDays: number;
      estimatedCutBdt: number;
    }>(
      `${base}/employees/${encodeURIComponent(employeeId)}/lwp-cut-estimate?days=${encodeURIComponent(String(days))}`,
    ),
  listBalances: (opts?: ListLeaveBalancesQuery) =>
    apiRequest<LeaveBalance[] | LeaveBalanceListResult>(
      `${base}/balances${balancesQuery(opts)}`,
    ),
  listBalancesPaged: async (opts?: ListLeaveBalancesQuery) => {
    const page = opts?.page ?? 1;
    const pageSize = opts?.pageSize ?? 25;
    const result = await leaveApi.listBalances({ ...opts, page, pageSize });
    return coercePagedResult(result, page, pageSize);
  },
  balancesSummary: (year?: number) => {
    const q = new URLSearchParams();
    if (year != null) q.set('year', String(year));
    const qs = q.toString();
    return apiRequest<{
      year: number;
      remainingTotal: number;
      balanceRows: number;
    }>(`${base}/balances/summary${qs ? `?${qs}` : ''}`);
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
  applicationContext: () =>
    apiRequest<LeaveApplicationContext>(`${base}/me/application-context`),
  previewDays: (payload: PreviewLeaveDaysPayload) =>
    apiRequest<PreviewLeaveDaysResult>(`${base}/preview-days`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  dayOptions: (from: string, to: string, employeeId?: string) => {
    const q = new URLSearchParams({ from, to });
    if (employeeId) q.set('employeeId', employeeId);
    return apiRequest<LeaveDayOptionsResult>(`${base}/day-options?${q}`);
  },
  inboxQueue: (init?: RequestInit) =>
    apiRequest<LeaveInboxQueue>(`${base}/inbox/queue`, init),
  offToday: (init?: RequestInit) =>
    apiRequest<LeaveOffToday>(`${base}/off-today`, init),
  listRequests: (opts?: ListLeaveRequestsQuery) =>
    apiRequest<LeaveRequest[] | LeaveRequestListResult>(
      `${base}/requests${requestsQuery(opts)}`,
    ),
  listRequestsPaged: async (opts?: ListLeaveRequestsQuery) => {
    const page = opts?.page ?? 1;
    const pageSize = opts?.pageSize ?? 25;
    const result = await leaveApi.listRequests({ ...opts, page, pageSize });
    return coercePagedResult(result, page, pageSize);
  },
  /** Fetch every matching request (paginated) for exports / trackers. */
  listAllRequests: async (opts?: ListLeaveRequestsQuery) => {
    const pageSize = 200;
    const items: LeaveRequest[] = [];
    let page = 1;
    let total = Number.POSITIVE_INFINITY;
    while (items.length < total) {
      const paged = await leaveApi.listRequestsPaged({
        ...opts,
        page,
        pageSize,
      });
      total = paged.total;
      items.push(...paged.items);
      if (!paged.items.length) break;
      page += 1;
      if (page > 250) break; // hard safety (~50k rows)
    }
    return { items, total, truncated: items.length < total };
  },
  exportRequestsCsv: async (opts?: ListLeaveRequestsQuery) => {
    const { items, total, truncated } = await leaveApi.listAllRequests(opts);
    const header =
      'id,employee,devicePin,leaveType,fromDate,toDate,dayPart,days,paidDays,withoutPayDays,status,reason,reviewNote,createdAt';
    const esc = (v: string | number | null | undefined) => {
      const raw = v == null ? '' : String(v);
      return /[",\n]/.test(raw) ? `"${raw.replaceAll('"', '""')}"` : raw;
    };
    const body = [
      header,
      ...items.map((r) =>
        [
          r.id,
          r.employeeName,
          r.devicePin,
          r.leaveTypeName,
          formatDate(r.fromDate),
          formatDate(r.toDate),
          r.dayPart,
          r.days,
          r.paidDays ?? '',
          r.withoutPayDays ?? '',
          r.status,
          r.reason,
          r.reviewNote,
          formatDateTime(r.createdAt),
        ]
          .map(esc)
          .join(','),
      ),
    ].join('\n');
    return {
      csv: `${body}\n`,
      count: items.length,
      total,
      truncated,
    };
  },
  myRequests: (opts?: {
    status?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const q = new URLSearchParams();
    if (opts?.status && opts.status !== 'all') q.set('status', opts.status);
    if (opts?.page != null) q.set('page', String(opts.page));
    if (opts?.pageSize != null) q.set('pageSize', String(opts.pageSize));
    const qs = q.toString();
    return apiRequest<LeaveRequest[] | LeaveRequestListResult>(
      `${base}/me/requests${qs ? `?${qs}` : ''}`,
    );
  },
  myRequestsPaged: async (opts?: {
    status?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const page = opts?.page ?? 1;
    const pageSize = opts?.pageSize ?? 25;
    const result = await leaveApi.myRequests({ ...opts, page, pageSize });
    return coercePagedResult(result, page, pageSize);
  },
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
  updateMyRequest: (id: string, payload: UpdateLeaveRequestPayload) =>
    apiRequest<LeaveRequest>(`${base}/me/requests/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updateForEmployee: (id: string, payload: UpdateLeaveRequestPayload) =>
    apiRequest<LeaveRequest>(`${base}/requests/${id}`, {
      method: 'PUT',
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
  adjustLwp: (id: string, payload: AdjustLeaveWithoutPayPayload) =>
    apiRequest<LeaveRequest>(`${base}/requests/${id}/adjust-lwp`, {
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
  updateHoliday: (id: string, payload: UpdateOrgHolidayPayload) =>
    apiRequest<OrgHoliday>(`${base}/holidays/${id}`, {
      method: 'PUT',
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
  listActivities: (opts?: ListLeaveActivitiesQuery) =>
    apiRequest<LeaveActivity[] | LeaveActivityListResult>(
      `${base}/activities${activitiesQuery(opts)}`,
    ),
  listActivitiesPaged: async (opts?: ListLeaveActivitiesQuery) => {
    const page = opts?.page ?? 1;
    const pageSize = opts?.pageSize ?? 25;
    const result = await leaveApi.listActivities({ ...opts, page, pageSize });
    return coercePagedResult(result, page, pageSize);
  },
};
