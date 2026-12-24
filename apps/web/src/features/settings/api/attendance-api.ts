import type {
  AttendanceConnectionInfo,
  AttendanceCorrectionQueue,
  AttendanceCorrectionRequest,
  AttendanceCorrectionRequestListResult,
  AttendanceLateConsideration,
  AttendanceLateConsiderationListResult,
  ListAttendanceCorrectionRequestsQuery,
  ListAttendanceLateConsiderationsQuery,
  AttendanceDailyListResult,
  AttendanceDailyRow,
  AttendanceReport,
  AttendanceReportQuery,
  AttendanceBulkActionResult,
  BulkLateConsiderPayload,
  BulkMarkPresentPayload,
  CreateAttendanceLateConsiderationPayload,
  CreateMyLateConsiderationPayload,
  ReviewAttendanceLateConsiderationPayload,
  AttendanceDevice,
  AttendanceEmployee,
  AttendanceEmployeeCounts,
  AttendancePeriodSummary,
  AttendancePolicy,
  AttendancePunch,
  AttendanceTodayAlerts,
  HrAttendanceDashboard,
  HrAttendanceStatus,
  HrAttendanceTrend,
  HrRequestsOverview,
  CompleteEmployeePromotionPayload,
  CreateAttendanceCorrectionRequestPayload,
  UpdateAttendanceCorrectionRequestPayload,
  CreateAttendanceDevicePayload,
  CreateAttendanceEmployeePayload,
  CreateEmployeeAssetPayload,
  CreateHrOrgOptionPayload,
  CreateManualAttendancePunchPayload,
  UpdateManualAttendancePunchPayload,
  EmployeeAsset,
  EmployeeCareerDueItem,
  EmployeeCareerDueQueue,
  EmployeeCareerEvent,
  ExtendEmployeeCareerTrackPayload,
  HrOrgOption,
  HrOrgOptionKind,
  ListAttendanceDailyQuery,
  ListAttendanceEmployeesQuery,
  AttendanceEmployeeListResult,
  MakeEmployeePermanentPayload,
  ReviewAttendanceCorrectionRequestPayload,
  SetEmployeeCareerTrackPayload,
  SetEmployeePromotionReviewPayload,
  SimulateAttendancePunchPayload,
  UpdateAttendanceDevicePayload,
  UpdateAttendanceEmployeePayload,
  UpdateAttendancePolicyPayload,
  UpdateEmployeeAssetPayload,
  UpdateHrOrgOptionPayload,
} from '@laam/types';

import { apiRequest, type ApiRequestOptions } from '@/lib/api/client';
import { coercePagedResult } from '@/lib/api/paged-result';

const base = '/crm/attendance';

function dailyQuery(filters: ListAttendanceDailyQuery): string {
  const q = new URLSearchParams({ from: filters.from, to: filters.to });
  if (filters.employeeId) q.set('employeeId', filters.employeeId);
  if (filters.teamId) q.set('teamId', filters.teamId);
  if (filters.customRoleId) q.set('customRoleId', filters.customRoleId);
  if (filters.department?.trim()) q.set('department', filters.department.trim());
  if (filters.q?.trim()) q.set('q', filters.q.trim());
  if (filters.status && filters.status !== 'all') {
    q.set('status', filters.status);
  }
  if (filters.page != null) q.set('page', String(filters.page));
  if (filters.pageSize != null) q.set('pageSize', String(filters.pageSize));
  if (filters.sortBy) q.set('sortBy', filters.sortBy);
  if (filters.sortDir) q.set('sortDir', filters.sortDir);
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
  if (filters.joinedFrom) q.set('joinedFrom', filters.joinedFrom);
  if (filters.joinedTo) q.set('joinedTo', filters.joinedTo);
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
  listDaily: (filters: ListAttendanceDailyQuery) =>
    apiRequest<AttendanceDailyRow[] | AttendanceDailyListResult>(
      `${base}/daily${dailyQuery(filters)}`,
    ),
  getReport: (filters: AttendanceReportQuery) => {
    const q = new URLSearchParams({ from: filters.from, to: filters.to });
    for (const teamId of filters.teamIds ?? []) q.append('teamId', teamId);
    for (const department of filters.departments ?? []) {
      q.append('department', department);
    }
    if (filters.q) q.set('q', filters.q);
    if (filters.page != null) q.set('page', String(filters.page));
    if (filters.pageSize != null) q.set('pageSize', String(filters.pageSize));
    return apiRequest<AttendanceReport>(`${base}/report?${q}`);
  },
  getReportFilters: () =>
    apiRequest<{ departments: string[]; teams: Array<{ id: string; name: string }> }>(
      `${base}/report-filters`,
    ),
  listDailyPaged: async (filters: ListAttendanceDailyQuery) => {
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 31;
    const result = await attendanceApi.listDaily({
      ...filters,
      page,
      pageSize,
    });
    return coercePagedResult(result, page, pageSize);
  },
  summary: (
    from: string,
    to: string,
    filters?: {
      employeeId?: string;
      teamId?: string;
      customRoleId?: string;
      department?: string;
    },
  ) => {
    const q = new URLSearchParams({ from, to });
    if (filters?.employeeId) q.set('employeeId', filters.employeeId);
    if (filters?.teamId) q.set('teamId', filters.teamId);
    if (filters?.customRoleId) q.set('customRoleId', filters.customRoleId);
    if (filters?.department?.trim()) {
      q.set('department', filters.department.trim());
    }
    return apiRequest<AttendancePeriodSummary>(`${base}/summary?${q.toString()}`);
  },
  todayAlerts: (init?: RequestInit) =>
    apiRequest<AttendanceTodayAlerts>(`${base}/alerts/today`, init),
  hrDashboard: (
    filters: { from: string; to: string; date?: string },
    init?: ApiRequestOptions,
  ) => {
    const q = new URLSearchParams({ from: filters.from, to: filters.to });
    if (filters.date) q.set('date', filters.date);
    return apiRequest<HrAttendanceDashboard>(
      `${base}/hr-dashboard?${q.toString()}`,
      init,
    );
  },
  hrDashboardStatus: (date: string, init?: ApiRequestOptions) =>
    apiRequest<HrAttendanceStatus>(
      `${base}/hr-dashboard/status?date=${encodeURIComponent(date)}`,
      init,
    ),
  hrDashboardTrend: (from: string, to: string, init?: ApiRequestOptions) => {
    const q = new URLSearchParams({ from, to });
    return apiRequest<HrAttendanceTrend>(
      `${base}/hr-dashboard/trend?${q.toString()}`,
      init,
    );
  },
  hrDashboardRequests: (from: string, to: string, init?: ApiRequestOptions) => {
    const q = new URLSearchParams({ from, to });
    return apiRequest<HrRequestsOverview>(
      `${base}/hr-dashboard/requests?${q.toString()}`,
      init,
    );
  },
  myDaily: (from: string, to: string) => {
    const q = new URLSearchParams({ from, to });
    return apiRequest<AttendanceDailyRow[]>(`${base}/me/daily?${q.toString()}`);
  },
  myDailyPaged: async (filters: {
    from: string;
    to: string;
    status?: ListAttendanceDailyQuery['status'];
    page?: number;
    pageSize?: number;
    sortDir?: 'asc' | 'desc';
  }) => {
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 31;
    const q = new URLSearchParams({
      from: filters.from,
      to: filters.to,
      page: String(page),
      pageSize: String(pageSize),
    });
    if (filters.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters.sortDir) q.set('sortDir', filters.sortDir);
    const result = await apiRequest<
      AttendanceDailyRow[] | AttendanceDailyListResult
    >(`${base}/me/daily?${q.toString()}`);
    return coercePagedResult(result, page, pageSize);
  },
  mySummary: (from: string, to: string) => {
    const q = new URLSearchParams({ from, to });
    return apiRequest<AttendancePeriodSummary>(
      `${base}/me/summary?${q.toString()}`,
    );
  },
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
  updateManualPunch: (id: string, payload: UpdateManualAttendancePunchPayload) =>
    apiRequest<AttendancePunch>(`${base}/punches/${id}`, {
      method: 'PUT',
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
  updateCorrectionRequest: (
    id: string,
    payload: UpdateAttendanceCorrectionRequestPayload,
  ) =>
    apiRequest<AttendanceCorrectionRequest>(
      `${base}/me/correction-requests/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),
  cancelCorrectionRequest: (id: string) =>
    apiRequest<AttendanceCorrectionRequest>(
      `${base}/me/correction-requests/${id}/cancel`,
      { method: 'POST', body: JSON.stringify({}) },
    ),
  correctionQueue: (init?: RequestInit) =>
    apiRequest<AttendanceCorrectionQueue>(
      `${base}/correction-requests/queue`,
      init,
    ),
  listCorrectionRequests: (
    opts: ListAttendanceCorrectionRequestsQuery,
  ) => {
    const q = new URLSearchParams();
    q.set('from', opts.from);
    q.set('to', opts.to);
    if (opts.status) q.set('status', opts.status);
    if (opts.page != null) q.set('page', String(opts.page));
    if (opts.pageSize != null) q.set('pageSize', String(opts.pageSize));
    return apiRequest<AttendanceCorrectionRequestListResult>(
      `${base}/correction-requests?${q.toString()}`,
    );
  },
  listCorrectionRequestsPaged: async (
    opts: ListAttendanceCorrectionRequestsQuery,
  ) => {
    const page = opts.page ?? 1;
    const pageSize = opts.pageSize ?? 25;
    const result = await attendanceApi.listCorrectionRequests({
      ...opts,
      page,
      pageSize,
    });
    return coercePagedResult(result, page, pageSize);
  },
  /** Fetch every matching correction (paginated) for HR list / export. */
  listAllCorrectionRequests: async (
    opts: Omit<ListAttendanceCorrectionRequestsQuery, 'page' | 'pageSize'>,
  ) => {
    const pageSize = 200;
    const items: AttendanceCorrectionRequest[] = [];
    let page = 1;
    let total = Number.POSITIVE_INFINITY;
    while (items.length < total) {
      const paged = await attendanceApi.listCorrectionRequestsPaged({
        ...opts,
        page,
        pageSize,
      });
      total = paged.total;
      items.push(...paged.items);
      if (!paged.items.length) break;
      page += 1;
      if (page > 250) break; // hard safety (~50k)
    }
    return { items, total, truncated: items.length < total };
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
  myLateConsiderations: (filters?: { from?: string; to?: string }) => {
    const q = new URLSearchParams();
    if (filters?.from) q.set('from', filters.from);
    if (filters?.to) q.set('to', filters.to);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiRequest<AttendanceLateConsideration[]>(
      `${base}/me/late-considerations${suffix}`,
    );
  },
  createMyLateConsideration: (payload: CreateMyLateConsiderationPayload) =>
    apiRequest<AttendanceLateConsideration>(`${base}/me/late-considerations`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  uploadLateConsiderationAttachment: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiRequest<{ key: string; url: string; name: string }>(
      `${base}/late-considerations/attachments`,
      {
        method: 'POST',
        body: form,
        json: false,
      },
    );
  },
  cancelMyLateConsideration: (id: string) =>
    apiRequest<{ deleted: true; id: string }>(
      `${base}/me/late-considerations/${encodeURIComponent(id)}/cancel`,
      { method: 'POST', body: JSON.stringify({}) },
    ),
  listLateConsiderations: (filters: ListAttendanceLateConsiderationsQuery) => {
    const q = new URLSearchParams({ from: filters.from, to: filters.to });
    if (filters.employeeId) q.set('employeeId', filters.employeeId);
    if (filters.status) q.set('status', filters.status);
    if (filters.page != null) q.set('page', String(filters.page));
    if (filters.pageSize != null) q.set('pageSize', String(filters.pageSize));
    return apiRequest<AttendanceLateConsiderationListResult>(
      `${base}/late-considerations?${q.toString()}`,
    );
  },
  createLateConsideration: (payload: CreateAttendanceLateConsiderationPayload) =>
    apiRequest<AttendanceLateConsideration>(`${base}/late-considerations`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  approveLateConsideration: (
    id: string,
    payload?: ReviewAttendanceLateConsiderationPayload,
  ) =>
    apiRequest<AttendanceLateConsideration>(
      `${base}/late-considerations/${encodeURIComponent(id)}/approve`,
      { method: 'POST', body: JSON.stringify(payload ?? {}) },
    ),
  rejectLateConsideration: (
    id: string,
    payload?: ReviewAttendanceLateConsiderationPayload,
  ) =>
    apiRequest<AttendanceLateConsideration>(
      `${base}/late-considerations/${encodeURIComponent(id)}/reject`,
      { method: 'POST', body: JSON.stringify(payload ?? {}) },
    ),
  revokeLateConsideration: (id: string) =>
    apiRequest<{ deleted: true; id: string }>(
      `${base}/late-considerations/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
  bulkLateConsider: (payload: BulkLateConsiderPayload) =>
    apiRequest<AttendanceBulkActionResult>(
      `${base}/late-considerations/bulk`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  bulkMarkPresent: (payload: BulkMarkPresentPayload) =>
    apiRequest<AttendanceBulkActionResult>(`${base}/punches/bulk-present`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listEmployees: async (filters?: ListAttendanceEmployeesQuery) => {
    // Always paged on the server — return first page items for rare legacy callers.
    const result = await attendanceApi.listEmployeesPaged({
      page: 1,
      pageSize: 200,
      ...filters,
    });
    return result.items;
  },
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
  getEmployee: (id: string) =>
    apiRequest<AttendanceEmployee>(`${base}/employees/${id}`),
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
  purgeEmployee: (id: string) =>
    apiRequest<{ ok: boolean }>(`${base}/employees/${id}/purge`, {
      method: 'DELETE',
    }),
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
    from?: string;
    to?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.deviceId) q.set('deviceId', params.deviceId);
    if (params?.manualOnly) q.set('manualOnly', '1');
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiRequest<AttendancePunch[]>(`${base}/punches${suffix}`);
  },
  listCareerEvents: (
    employeeId: string,
    params?: { page?: number; pageSize?: number },
  ) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.pageSize) q.set('pageSize', String(params.pageSize));
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiRequest<{
      items: EmployeeCareerEvent[];
      total: number;
      page: number;
      pageSize: number;
    }>(`${base}/employees/${employeeId}/career-events${suffix}`);
  },
  listAssets: (employeeId: string) =>
    apiRequest<EmployeeAsset[]>(`${base}/employees/${employeeId}/assets`),
  createAsset: (employeeId: string, payload: CreateEmployeeAssetPayload) =>
    apiRequest<EmployeeAsset>(`${base}/employees/${employeeId}/assets`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAsset: (
    employeeId: string,
    assetId: string,
    payload: UpdateEmployeeAssetPayload,
  ) =>
    apiRequest<EmployeeAsset>(
      `${base}/employees/${employeeId}/assets/${assetId}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),
  deleteAsset: (employeeId: string, assetId: string) =>
    apiRequest<{ ok: true }>(
      `${base}/employees/${employeeId}/assets/${assetId}`,
      { method: 'DELETE' },
    ),
  setCareerTrack: (employeeId: string, payload: SetEmployeeCareerTrackPayload) =>
    apiRequest<{ ok: true }>(`${base}/employees/${employeeId}/career-track`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  extendCareerTrack: (
    employeeId: string,
    payload: ExtendEmployeeCareerTrackPayload,
  ) =>
    apiRequest<{ ok: true }>(
      `${base}/employees/${employeeId}/career-track/extend`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  makePermanent: (employeeId: string, payload: MakeEmployeePermanentPayload) =>
    apiRequest<{ ok: true }>(`${base}/employees/${employeeId}/make-permanent`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  setPromotionReview: (
    employeeId: string,
    payload: SetEmployeePromotionReviewPayload,
  ) =>
    apiRequest<{ ok: true }>(
      `${base}/employees/${employeeId}/promotion-review`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),
  completePromotion: (
    employeeId: string,
    payload: CompleteEmployeePromotionPayload,
  ) =>
    apiRequest<{ ok: true }>(
      `${base}/employees/${employeeId}/promotion/complete`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  careerDueQueue: (init?: RequestInit) =>
    apiRequest<EmployeeCareerDueQueue>(`${base}/career-due/queue`, init),
  listCareerDue: (withinDays?: number) => {
    const q = new URLSearchParams();
    if (withinDays != null) q.set('withinDays', String(withinDays));
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiRequest<EmployeeCareerDueItem[]>(`${base}/career-due${suffix}`);
  },
  notifyCareerDue: () =>
    apiRequest<{ sent: number }>(`${base}/career-due/notify`, {
      method: 'POST',
    }),
};
