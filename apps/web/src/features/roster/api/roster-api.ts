import type {
  BulkUpsertMyRosterDayPayload,
  BulkUpsertRosterAssignmentsPayload,
  CopyRosterWeekPayload,
  CreateShiftTemplatePayload,
  RosterAssignment,
  RosterBoard,
  RosterMismatchItem,
  RosterOnDutyItem,
  RosterTodayCoverage,
  ShiftTemplate,
  UpdateShiftTemplatePayload,
  UpsertMyRosterDayPayload,
  UpsertRosterAssignmentPayload,
} from '@laam/types';

import { apiRequest } from '@/lib/api/client';

const base = '/crm/roster';

export const rosterApi = {
  listTemplates: () => apiRequest<ShiftTemplate[]>(`${base}/templates`),
  createTemplate: (payload: CreateShiftTemplatePayload) =>
    apiRequest<ShiftTemplate>(`${base}/templates`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTemplate: (id: string, payload: UpdateShiftTemplatePayload) =>
    apiRequest<ShiftTemplate>(`${base}/templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deactivateTemplate: (id: string) =>
    apiRequest<ShiftTemplate>(`${base}/templates/${id}`, {
      method: 'DELETE',
    }),
  deleteTemplate: (id: string) =>
    apiRequest<{
      deleted: true;
      id: string;
      clearedRosterDays?: number;
      clearedEmployeePrefs?: number;
    }>(`${base}/templates/${encodeURIComponent(id)}/permanent`, {
      method: 'DELETE',
    }),
  getBoard: (
    from: string,
    to: string,
    opts?: {
      employeeId?: string;
      q?: string;
      page?: number;
      pageSize?: number;
    },
  ) => {
    const q = new URLSearchParams({ from, to });
    if (opts?.employeeId) q.set('employeeId', opts.employeeId);
    if (opts?.q?.trim()) q.set('q', opts.q.trim());
    if (opts?.page != null) q.set('page', String(opts.page));
    if (opts?.pageSize != null) q.set('pageSize', String(opts.pageSize));
    return apiRequest<RosterBoard>(`${base}/board?${q}`);
  },
  listAssignments: (
    from: string,
    to: string,
    opts?: { employeeId?: string },
  ) => {
    const q = new URLSearchParams({ from, to });
    if (opts?.employeeId) q.set('employeeId', opts.employeeId);
    return apiRequest<RosterAssignment[]>(`${base}/assignments?${q}`);
  },
  upsertAssignment: (payload: UpsertRosterAssignmentPayload) =>
    apiRequest<RosterAssignment>(`${base}/assignments`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  bulkUpsert: (payload: BulkUpsertRosterAssignmentsPayload) =>
    apiRequest<{ upserted: number }>(`${base}/assignments/bulk`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteAssignment: (employeeId: string, date: string) =>
    apiRequest<{ deleted: boolean }>(
      `${base}/assignments/${encodeURIComponent(employeeId)}/${encodeURIComponent(date)}`,
      { method: 'DELETE' },
    ),
  copyRange: (payload: CopyRosterWeekPayload) =>
    apiRequest<{ copied: number }>(`${base}/copy-range`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  todayCoverage: (date?: string, init?: RequestInit) => {
    const q = date ? `?date=${encodeURIComponent(date)}` : '';
    return apiRequest<RosterTodayCoverage>(`${base}/today${q}`, init);
  },
  onDuty: (date?: string) => {
    const q = date ? `?date=${encodeURIComponent(date)}` : '';
    return apiRequest<RosterOnDutyItem[]>(`${base}/on-duty${q}`);
  },
  mismatches: (date?: string) => {
    const q = date ? `?date=${encodeURIComponent(date)}` : '';
    return apiRequest<RosterMismatchItem[]>(`${base}/mismatches${q}`);
  },
  myAssignments: (from: string, to: string) =>
    apiRequest<RosterAssignment[]>(
      `${base}/me/assignments?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    ),
  myActiveTemplates: () =>
    apiRequest<ShiftTemplate[]>(`${base}/me/templates`),
  upsertMyDay: (payload: UpsertMyRosterDayPayload) =>
    apiRequest<RosterAssignment>(`${base}/me/assignments`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  bulkUpsertMyDays: (payload: BulkUpsertMyRosterDayPayload) =>
    apiRequest<{ upserted: number }>(`${base}/me/assignments/bulk`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteMyDay: (date: string) =>
    apiRequest<{ deleted: boolean }>(
      `${base}/me/assignments/${encodeURIComponent(date)}`,
      { method: 'DELETE' },
    ),
};
