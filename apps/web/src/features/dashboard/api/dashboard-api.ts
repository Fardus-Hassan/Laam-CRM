import type { DashboardResponse, UserRole } from '@laam/types';
import { dashboardResponseSchema } from '@laam/types';

import { apiRequest } from '@/lib/api/client';
import { crmEndpoints } from '@/lib/api/endpoints';
import { ApiError } from '@/lib/api/errors';
import { getMockDashboardForRole } from '@/features/dashboard/data/mocks';
import { applyDateRangeToSalesHead } from '@/features/dashboard/lib/apply-date-range';

export type DashboardQuery = {
  from: string;
  to: string;
};

const DASHBOARD_FETCH_TIMEOUT_MS = 8_000;

function buildDashboardUrl(role: UserRole, query?: DashboardQuery): string {
  const params = new URLSearchParams({ role });
  if (query) {
    params.set('from', query.from);
    params.set('to', query.to);
  }
  return `${crmEndpoints.dashboard}?${params.toString()}`;
}

function applyMockDateRange(
  response: DashboardResponse,
  query?: DashboardQuery,
): DashboardResponse {
  if (!query || response.kind !== 'sales_head') {
    return response;
  }

  return {
    kind: 'sales_head',
    data: applyDateRangeToSalesHead(
      response.data,
      new Date(query.from),
      new Date(query.to),
    ),
  };
}

export function getDashboardFallback(
  role: UserRole,
  query?: DashboardQuery,
): DashboardResponse {
  return applyMockDateRange(getMockDashboardForRole(role), query);
}

/**
 * Fetches role-scoped dashboard payload.
 * Times out → mock fallback so the UI never stays on skeleton forever.
 */
export async function fetchDashboard(
  role: UserRole,
  query?: DashboardQuery,
  options?: { signal?: AbortSignal },
): Promise<DashboardResponse> {
  const useHttpApi = process.env.NEXT_PUBLIC_USE_API === 'true';
  if (!useHttpApi) {
    return getDashboardFallback(role, query);
  }
  try {
    const data = await apiRequest<unknown>(buildDashboardUrl(role, query), {
      signal: options?.signal,
      timeoutMs: DASHBOARD_FETCH_TIMEOUT_MS,
    });
    const parsed = dashboardResponseSchema.safeParse(data);
    if (!parsed.success) {
      return getDashboardFallback(role, query);
    }
    return parsed.data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return getDashboardFallback(role, query);
    }
    // Timeout / network / 5xx → still show dashboard
    if (
      error instanceof ApiError &&
      (error.status === 408 || error.status >= 500)
    ) {
      return getDashboardFallback(role, query);
    }
    if (error instanceof TypeError) {
      return getDashboardFallback(role, query);
    }
    throw error;
  }
}

/** @deprecated Use fetchDashboard(role) — kept for backward compatibility. */
export async function fetchDashboardStats() {
  const dashboard = await fetchDashboard('org_admin');
  if (dashboard.kind === 'default') {
    return {
      pipelineValue: String(dashboard.data.kpis[0]?.value ?? '—'),
      openDeals: Number(dashboard.data.kpis[1]?.value ?? 0),
      newLeads: Number(dashboard.data.kpis[2]?.value ?? 0),
    };
  }

  return {
    pipelineValue: '৳ 12.4L',
    openDeals: 28,
    newLeads: 14,
  };
}
