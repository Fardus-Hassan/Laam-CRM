import type {
  DashboardLayoutItem,
  DashboardLayoutResponse,
  DashboardTemplate,
  UpdateDashboardLayoutPayload,
} from '@laam/types';
import {
  ORG_ADMIN_DASHBOARD_LAYOUT_KEY,
  ROLE_DASHBOARD_TEMPLATE,
  catalogForTemplate,
  defaultLayoutForTemplate,
  mergeDashboardLayout,
} from '@laam/types';
import type { SessionUser } from '@laam/types';

import { apiRequest } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { env } from '@/config/env';
import {
  clearDashboardLayoutCache,
  writeDashboardLayoutCache,
} from '@/features/dashboard/data/dashboard-layout-cache';
import { getStoredAccessToken } from '@/lib/auth-token';

/** Same-origin BFF — bypasses browser 6-connection limit on the Nest host. */
const LAYOUT_BFF = '/api/bff/crm/dashboard-layouts';

/** Layout key for the signed-in user: custom role id, or Org Admin. */
export function resolveLayoutRoleId(
  user: Pick<SessionUser, 'role' | 'customRoleId'> | null | undefined,
): string | undefined {
  if (!user) return undefined;
  if (user.customRoleId) return user.customRoleId;
  if (user.role === 'org_admin') return ORG_ADMIN_DASHBOARD_LAYOUT_KEY;
  return undefined;
}

function orgIdFromToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = getStoredAccessToken();
    if (!token) return null;
    const segment = token.split('.')[1];
    if (!segment) return null;
    const json = atob(segment.replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(json) as {
      organizationId?: string | null;
      orgId?: string | null;
    };
    return payload.organizationId ?? payload.orgId ?? null;
  } catch {
    return null;
  }
}

function cacheLayoutResponse(response: DashboardLayoutResponse) {
  writeDashboardLayoutCache(orgIdFromToken(), {
    template: response.template,
    widgets: response.widgets,
    source: response.source,
    updatedAt: response.updatedAt,
    roleId: response.roleId,
  });
}

function localLayoutResponse(
  template: DashboardTemplate,
  saved?: DashboardLayoutItem[] | null,
  roleId?: string,
): DashboardLayoutResponse {
  const layout = saved?.length
    ? mergeDashboardLayout(template, saved)
    : defaultLayoutForTemplate(template);
  return {
    ...layout,
    catalog: catalogForTemplate(template),
    roleId,
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableSaveError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return error.status === 408 || error.status === 429 || error.status >= 500;
}

export async function fetchDashboardLayout(options: {
  roleId?: string;
  template?: DashboardTemplate;
}): Promise<DashboardLayoutResponse> {
  const template =
    options.template ??
    (options.roleId === ORG_ADMIN_DASHBOARD_LAYOUT_KEY
      ? ROLE_DASHBOARD_TEMPLATE.org_admin
      : 'default');

  if (!env.useApi) {
    return localLayoutResponse(template, null, options.roleId);
  }

  const params = new URLSearchParams();
  if (options.roleId) params.set('roleId', options.roleId);
  else params.set('template', template);

  try {
    const response = await apiRequest<DashboardLayoutResponse>(
      `${LAYOUT_BFF}?${params.toString()}`,
      { timeoutMs: 12_000, sameOrigin: true },
    );
    cacheLayoutResponse({
      ...response,
      roleId: response.roleId ?? options.roleId,
    });
    return response;
  } catch {
    return localLayoutResponse(template, null, options.roleId);
  }
}

export async function saveDashboardLayout(
  payload: UpdateDashboardLayoutPayload,
): Promise<DashboardLayoutResponse> {
  const template =
    payload.template ??
    (payload.roleId === ORG_ADMIN_DASHBOARD_LAYOUT_KEY
      ? ROLE_DASHBOARD_TEMPLATE.org_admin
      : payload.role
        ? ROLE_DASHBOARD_TEMPLATE[payload.role]
        : 'default');

  if (!env.useApi) {
    const local = localLayoutResponse(template, payload.widgets, payload.roleId);
    cacheLayoutResponse(local);
    return local;
  }

  const attempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await apiRequest<DashboardLayoutResponse>(LAYOUT_BFF, {
        method: 'PUT',
        body: JSON.stringify(payload),
        timeoutMs: 15_000,
        sameOrigin: true,
      });
      if (!response.updatedAt) {
        throw new ApiError(502, 'Save did not persist on server', {
          code: 'SAVE_NOT_PERSISTED',
        });
      }
      cacheLayoutResponse({
        ...response,
        roleId: response.roleId ?? payload.roleId,
      });
      return response;
    } catch (error) {
      lastError = error;
      if (!isRetryableSaveError(error) || attempt === attempts) break;
      await sleep(300 * attempt);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Failed to save dashboard layout');
}

export async function resetDashboardLayout(options: {
  roleId?: string;
  template?: DashboardTemplate;
}): Promise<DashboardLayoutResponse> {
  const template =
    options.template ??
    (options.roleId === ORG_ADMIN_DASHBOARD_LAYOUT_KEY
      ? ROLE_DASHBOARD_TEMPLATE.org_admin
      : 'default');

  if (!env.useApi) {
    clearDashboardLayoutCache(orgIdFromToken(), options);
    return localLayoutResponse(template, null, options.roleId);
  }

  const params = new URLSearchParams();
  if (options.roleId) params.set('roleId', options.roleId);
  else params.set('template', template);

  const response = await apiRequest<DashboardLayoutResponse>(
    `${LAYOUT_BFF}?${params.toString()}`,
    { method: 'DELETE', timeoutMs: 15_000, sameOrigin: true },
  );
  cacheLayoutResponse({
    ...response,
    roleId: response.roleId ?? options.roleId,
  });
  return response;
}
