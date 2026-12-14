import type { Permission } from '@laam/types';
import { hasPermission } from '@laam/types';

import { getUniversalNavRegistry } from '@/features/navigation/config/universal-nav-registry';
import type { NavChildDefinition, UniversalNavItem } from '@/features/navigation/types/universal-nav';

type PathAccessRule = {
  permissions: Permission[];
  match: 'any' | 'all';
};

function normalizePath(pathname: string): string {
  const clean = pathname.split('?')[0] ?? pathname;
  if (clean.length > 1 && clean.endsWith('/')) {
    return clean.slice(0, -1);
  }
  return clean;
}

function collectUrlRules(
  items: UniversalNavItem[] | NavChildDefinition[],
  map: Map<string, PathAccessRule[]>,
) {
  for (const item of items) {
    if ('url' in item && item.url) {
      const path = normalizePath(item.url);
      const rule: PathAccessRule = {
        permissions: [...item.permissions],
        match: ('permissionMatch' in item && item.permissionMatch) || 'any',
      };
      const existing = map.get(path) ?? [];
      map.set(path, [...existing, rule]);
    }
    if (item.children?.length) {
      collectUrlRules(item.children, map);
    }
  }
}

/** Known dashboard routes not always listed as top-level nav URLs. */
const EXTRA_DASHBOARD_PATH_RULES: Record<string, PathAccessRule> = {
  '/dashboard/deals': { permissions: ['deals.view'], match: 'any' },
  '/dashboard/pipeline': { permissions: ['pipeline.view'], match: 'any' },
  '/dashboard/companies': { permissions: ['companies.view'], match: 'any' },
  '/dashboard/orders': { permissions: ['orders.view'], match: 'any' },
  '/dashboard/activities': { permissions: ['activities.view'], match: 'any' },
  '/dashboard/inventory': { permissions: ['inventory.view'], match: 'any' },
  '/dashboard/inventory/brands': { permissions: ['inventory.view'], match: 'any' },
  '/dashboard/inventory/products/new': { permissions: ['inventory.create'], match: 'any' },
  '/dashboard/inventory/warehouses': {
    permissions: ['inventory.view', 'inventory.warehouses'],
    match: 'any',
  },
  '/dashboard/inventory/lots': {
    permissions: ['inventory.view'],
    match: 'any',
  },
  '/dashboard/inventory/units': {
    permissions: ['inventory.view', 'inventory.edit'],
    match: 'any',
  },
  '/dashboard/inventory/store': {
    permissions: ['inventory.view'],
    match: 'any',
  },
  '/dashboard/inventory/fg-store': {
    permissions: ['inventory.view'],
    match: 'any',
  },
  '/dashboard/inventory/mixer': {
    permissions: ['inventory.view', 'inventory.mixer'],
    match: 'any',
  },
  '/dashboard/inventory/purchase': {
    permissions: ['inventory.purchase'],
    match: 'any',
  },
  '/dashboard/inventory/purchase-approval': {
    permissions: ['inventory.approve', 'inventory.purchase'],
    match: 'any',
  },
  '/dashboard/inventory/purchase-returns': {
    permissions: ['inventory.purchase'],
    match: 'any',
  },
  '/dashboard/inventory/adjustment': {
    permissions: ['inventory.adjust'],
    match: 'any',
  },
  '/dashboard/inventory/reconciliation': {
    permissions: ['inventory.view'],
    match: 'any',
  },
  '/dashboard/accounting': { permissions: ['accounting.view'], match: 'any' },
  '/dashboard/settings/brand': {
    permissions: ['brand.view', 'brand.manage'],
    match: 'any',
  },
  '/dashboard/settings/attendance': {
    permissions: ['attendance.manage', 'settings.manage'],
    match: 'any',
  },
  '/dashboard/settings/integrations/attendance-devices': {
    permissions: ['attendance.manage', 'settings.manage'],
    match: 'any',
  },
  '/dashboard/settings/categories': {
    permissions: ['inventory.view', 'inventory.create', 'inventory.edit'],
    match: 'any',
  },
  '/dashboard/notifications': { permissions: ['notifications.view'], match: 'any' },
  '/dashboard/platform/brand': {
    permissions: ['platform.view', 'platform.manage'],
    match: 'any',
  },
  '/dashboard/platform/tenants': {
    permissions: ['platform.view', 'platform.manage'],
    match: 'any',
  },
  '/dashboard/users': {
    permissions: ['users.view', 'users.manage', 'users.invite'],
    match: 'any',
  },
};

/**
 * Personal account routes — available to every authenticated user.
 * Page UI still gates admin-only sections (e.g. Staff OTP inbox).
 */
const AUTHENTICATED_ONLY_PATHS = new Set<string>([
  '/dashboard/settings/security',
  '/dashboard/profile',
]);

let cachedMap: Map<string, PathAccessRule[]> | null = null;

function pathRuleMap(): Map<string, PathAccessRule[]> {
  if (!cachedMap) {
    cachedMap = new Map();
    for (const group of getUniversalNavRegistry()) {
      collectUrlRules(group.items, cachedMap);
    }
    for (const [path, rule] of Object.entries(EXTRA_DASHBOARD_PATH_RULES)) {
      const existing = cachedMap.get(path) ?? [];
      cachedMap.set(path, [...existing, rule]);
    }
  }
  return cachedMap;
}

function rulesAllow(
  rules: PathAccessRule[],
  userPermissions: readonly Permission[],
): boolean {
  return rules.some((rule) =>
    hasPermission(userPermissions, rule.permissions, rule.match),
  );
}

/** Returns required permissions for a dashboard path (first matching rule), or null. */
export function requiredPermissionsForPath(pathname: string): Permission[] | null {
  const path = normalizePath(pathname);
  const map = pathRuleMap();
  const direct = map.get(path);
  if (direct?.length) {
    return direct[0]?.permissions ?? null;
  }

  let best: { path: string; rules: PathAccessRule[] } | null = null;
  for (const [candidate, rules] of map.entries()) {
    if (path === candidate || path.startsWith(`${candidate}/`)) {
      if (!best || candidate.length > best.path.length) {
        best = { path: candidate, rules };
      }
    }
  }

  return best?.rules[0]?.permissions ?? null;
}

export function canAccessPath(
  pathname: string,
  userPermissions: readonly Permission[],
): boolean {
  const path = normalizePath(pathname);

  if (AUTHENTICATED_ONLY_PATHS.has(path)) {
    return true;
  }

  const map = pathRuleMap();

  if (map.has(path)) {
    return rulesAllow(map.get(path) ?? [], userPermissions);
  }

  let best: { path: string; rules: PathAccessRule[] } | null = null;
  for (const [candidate, rules] of map.entries()) {
    if (path === candidate || path.startsWith(`${candidate}/`)) {
      if (!best || candidate.length > best.path.length) {
        best = { path: candidate, rules };
      }
    }
  }

  if (!best?.rules.length) {
    if (path === '/dashboard' || path.startsWith('/dashboard/')) {
      return false;
    }
    return true;
  }

  return rulesAllow(best.rules, userPermissions);
}
