import type { CourierStatusMap, OrderStatusDisplayMode } from '@laam/types';

import { ORDER_STATUSES_CHANGED } from '@/features/orders/data/order-status-store';

let maps: CourierStatusMap[] = [];

function notify(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(ORDER_STATUSES_CHANGED));
}

export function getCourierStatusMaps(): CourierStatusMap[] {
  return maps;
}

export function setCourierStatusMaps(next: CourierStatusMap[]): void {
  maps = next;
  notify();
}

export function replaceCourierStatusMap(row: CourierStatusMap): void {
  const index = maps.findIndex((item) => item.id === row.id);
  maps = index >= 0 ? maps.map((item) => (item.id === row.id ? row : item)) : [...maps, row];
  notify();
}

export function clearCourierStatusMaps(): void {
  maps = [];
  notify();
}

export function courierShowsInSidebar(row: CourierStatusMap): boolean {
  if (!row.isActive || !row.parentSlug) return false;
  if (row.showInSidebar != null) return row.showInSidebar;
  return row.displayMode === 'sidebar' || row.displayMode === 'sidebar_and_tab';
}

export function courierShowsInNestedTabs(row: CourierStatusMap): boolean {
  if (!row.isActive || !row.parentSlug) return false;
  if (row.showInNestedTabs != null) return row.showInNestedTabs;
  return row.displayMode === 'nested_tab' || row.displayMode === 'sidebar_and_tab';
}

export function getCourierTabsForParent(parentSlug: string): CourierStatusMap[] {
  return maps
    .filter((row) => row.parentSlug === parentSlug && courierShowsInNestedTabs(row))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
}

export function getCourierSidebarForParent(parentSlug: string): CourierStatusMap[] {
  return maps
    .filter((row) => row.parentSlug === parentSlug && courierShowsInSidebar(row))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
}

export function courierStatusHref(
  row: CourierStatusMap,
  parentIsQueue: boolean,
): string {
  const query = `courier=${encodeURIComponent(row.provider)}&courierStatusSlug=${encodeURIComponent(row.slug)}`;
  if (row.parentSlug && parentIsQueue) {
    return `/dashboard/orders/queues/${row.parentSlug}?${query}`;
  }
  const parent = row.parentSlug ? `&tabParent=${encodeURIComponent(row.parentSlug)}` : '';
  return `/dashboard/orders?${query}${parent}`;
}

export const COURIER_DISPLAY_OPTIONS: Array<{ value: OrderStatusDisplayMode; label: string }> = [
  { value: 'filter_only', label: 'Hidden (filter only)' },
  { value: 'sidebar', label: 'Sidebar' },
  { value: 'nested_tab', label: 'Page tabs' },
  { value: 'sidebar_and_tab', label: 'Sidebar + page tabs' },
];
