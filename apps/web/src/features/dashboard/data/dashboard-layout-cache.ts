import type {
  DashboardLayout,
  DashboardLayoutItem,
  DashboardTemplate,
} from '@laam/types';

const CACHE_PREFIX = 'laam:dashboard-layout:v12:';

export type CachedDashboardLayout = {
  template: DashboardTemplate;
  widgets: DashboardLayoutItem[];
  source: DashboardLayout['source'];
  updatedAt?: string;
  roleId?: string;
};

function storageKey(
  orgId: string,
  options: { roleId?: string; template?: DashboardTemplate },
) {
  const scope = options.roleId
    ? `roleId:${options.roleId}`
    : `template:${options.template ?? 'default'}`;
  return `${CACHE_PREFIX}${orgId}:${scope}`;
}

export function readDashboardLayoutCache(
  orgId: string | null | undefined,
  options: { roleId?: string; template?: DashboardTemplate },
): CachedDashboardLayout | null {
  if (!orgId || typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(storageKey(orgId, options));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedDashboardLayout;
    if (!parsed?.widgets?.length || !parsed.template) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeDashboardLayoutCache(
  orgId: string | null | undefined,
  layout: CachedDashboardLayout,
): void {
  if (!orgId || typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      storageKey(orgId, {
        roleId: layout.roleId,
        template: layout.roleId ? undefined : layout.template,
      }),
      JSON.stringify(layout),
    );
  } catch {
    // Quota / private mode — ignore
  }
}

export function clearDashboardLayoutCache(
  orgId: string | null | undefined,
  options: { roleId?: string; template?: DashboardTemplate },
): void {
  if (!orgId || typeof window === 'undefined') return;
  try {
    localStorage.removeItem(storageKey(orgId, options));
  } catch {
    // ignore
  }
}
