import type { HrAttendanceDashboard } from '@laam/types';

import type { ApiRequestOptions } from '@/lib/api/client';
import { attendanceApi } from '@/features/settings/api/attendance-api';

/**
 * In-flight dedupe so Attendance trend + HR requests (same month range)
 * share one `/hr-dashboard` round-trip instead of 2× listDaily work.
 */
const inflight = new Map<string, Promise<HrAttendanceDashboard>>();

export function fetchHrAttendanceDashboardBundle(
  from: string,
  to: string,
  date: string,
  init?: ApiRequestOptions,
): Promise<HrAttendanceDashboard> {
  const key = `${from}|${to}|${date}`;
  const existing = inflight.get(key);
  if (existing) {
    return existing;
  }

  const request = attendanceApi
    .hrDashboard({ from, to, date }, { ...init, timeoutMs: 60_000 })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, request);
  return request;
}
