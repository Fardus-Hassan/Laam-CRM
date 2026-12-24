import type { AttendanceDailyRow, ListAttendanceDailyQuery } from '@laam/types';

import { attendanceApi } from '@/features/settings/api/attendance-api';

const EXPORT_PAGE_SIZE = 500;

/** Walk every backend page so export still includes the full filtered range. */
export async function fetchAllDailyRows(
  filters: Omit<ListAttendanceDailyQuery, 'page' | 'pageSize'>,
): Promise<AttendanceDailyRow[]> {
  const items: AttendanceDailyRow[] = [];
  let page = 1;
  let total = Number.POSITIVE_INFINITY;
  while (items.length < total) {
    const paged = await attendanceApi.listDailyPaged({
      ...filters,
      page,
      pageSize: EXPORT_PAGE_SIZE,
    });
    total = paged.total;
    items.push(...paged.items);
    if (!paged.items.length) break;
    page += 1;
  }
  return items;
}

export async function fetchAllMyDailyRows(filters: {
  from: string;
  to: string;
  status?: ListAttendanceDailyQuery['status'];
  sortDir?: 'asc' | 'desc';
}): Promise<AttendanceDailyRow[]> {
  const items: AttendanceDailyRow[] = [];
  let page = 1;
  let total = Number.POSITIVE_INFINITY;
  while (items.length < total) {
    const paged = await attendanceApi.myDailyPaged({
      ...filters,
      page,
      pageSize: EXPORT_PAGE_SIZE,
    });
    total = paged.total;
    items.push(...paged.items);
    if (!paged.items.length) break;
    page += 1;
  }
  return items;
}
