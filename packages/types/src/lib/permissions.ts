import type { UserRole } from './roles.js';
import {
  isValidPermission,
  isPlatformOnlyPermission,
  PERMISSIONS,
  permissionSchema,
  type Permission,
  TENANT_PERMISSIONS,
  TENANT_PERMISSION_GROUPS,
  PERMISSION_CATALOG,
  PERMISSION_GROUPS,
  PERMISSION_LABELS,
} from './permission-catalog.js';

export {
  permissionSchema,
  PERMISSIONS,
  PERMISSION_CATALOG,
  PERMISSION_GROUPS,
  PERMISSION_LABELS,
  TENANT_PERMISSIONS,
  TENANT_PERMISSION_GROUPS,
  isValidPermission,
  isPlatformOnlyPermission,
  type Permission,
};

export type UserPermissionInput = {
  role: UserRole;
  /** Permissions from assigned custom role (tenant). */
  customRolePermissions?: readonly Permission[];
  /** Extra grants on top of role. */
  permissionGrants?: readonly string[];
  /** Explicit denies (wins over grants). */
  permissionDenies?: readonly string[];
  /** @deprecated Use permissionGrants — kept for backward compatibility. */
  permissions?: readonly string[];
};

/** Preset permission sets for system/demo roles. */
export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  super_admin: [
    'dashboard.view',
    'dashboard.widget.platform',
    'dashboard.widget.revenue',
    'dashboard.widget.orders',
    'dashboard.widget.leads',
    'dashboard.widget.team',
    'dashboard.widget.marketing',
    'reports.view',
    'reports.export',
    'users.view',
    'users.manage',
    'platform.view',
    'platform.manage',
    'roles.view',
    'roles.manage',
    'permissions.manage',
  ],
  org_admin: [...TENANT_PERMISSIONS],
  ceo: [
    'dashboard.view',
    'dashboard.widget.revenue',
    'dashboard.widget.orders',
    'dashboard.widget.leads',
    'dashboard.widget.team',
    'dashboard.widget.marketing',
    'contacts.view',
    'companies.view',
    'leads.view',
    'leads.export',
    'deals.view',
    'pipeline.view',
    'orders.view',
    'orders.export',
    'campaigns.view',
    'incentive.view',
    'incentive.manage',
    'attendance.self',
    'attendance.view',
    'attendance.manage',
    'leave.self',
    'leave.view',
    'leave.manage',
    'payroll.self',
    'payroll.view',
    'payroll.manage',
    'tasks.view',
    'activities.view',
    'inventory.view',
    'inventory.create',
    'inventory.edit',
    'inventory.adjust',
    'inventory.delete',
    'inventory.purchase',
    'inventory.approve',
    'inventory.export',
    'inventory.warehouses',
    'inventory.mixer',
    'accounting.view',
    'accounting.create',
    'accounting.edit',
    'accounting.export',
    'accounting.manage',
    'reports.view',
    'reports.export',
    'users.view',
    'users.manage',
    'users.invite',
    'roles.view',
    'settings.view',
    'settings.manage',
    'brand.view',
    'brand.manage',
    'billing.view',
    'billing.manage',
    'security.view',
    'security.manage',
    'courier.view',
    'courier.manage',
    'support.view',
    'support.create',
    'support.manage',
    'coupons.view',
    'coupons.manage',
    'recycle.view',
    'recycle.manage',
    'knowledge.view',
    'knowledge.manage',
  ],
  team_leader: [
    'dashboard.view',
    'dashboard.widget.orders',
    'dashboard.widget.leads',
    'dashboard.widget.team',
    'contacts.view',
    'leads.view',
    'leads.assign',
    'deals.view',
    'pipeline.view',
    'orders.view',
    'orders.assign',
    'orders.confirm',
    'incentive.view',
    'attendance.self',
    'attendance.view',
    'leave.self',
    'leave.view',
    'payroll.self',
    'tasks.view',
    'tasks.assign',
    'activities.view',
    'activities.create',
    'activities.edit',
    'inventory.view',
    'inventory.adjust',
    'reports.view',
  ],
  sales_manager: [
    'dashboard.view',
    'dashboard.widget.revenue',
    'dashboard.widget.orders',
    'dashboard.widget.leads',
    'dashboard.widget.team',
    'contacts.view',
    'contacts.create',
    'companies.view',
    'leads.view',
    'leads.create',
    'leads.assign',
    'leads.export',
    'deals.view',
    'deals.create',
    'deals.edit',
    'pipeline.view',
    'orders.view',
    'orders.create',
    'orders.confirm',
    'orders.cancel',
    'orders.assign',
    'orders.export',
    'incentive.view',
    'incentive.manage',
    'attendance.self',
    'attendance.view',
    'attendance.manage',
    'leave.self',
    'leave.view',
    'leave.manage',
    'payroll.self',
    'payroll.view',
    'payroll.manage',
    'tasks.view',
    'tasks.create',
    'activities.view',
    'activities.create',
    'activities.edit',
    'inventory.view',
    'inventory.create',
    'inventory.edit',
    'inventory.adjust',
    'inventory.delete',
    'inventory.purchase',
    'inventory.approve',
    'inventory.export',
    'inventory.warehouses',
    'inventory.mixer',
    'accounting.view',
    'accounting.create',
    'accounting.edit',
    'accounting.export',
    'courier.view',
    'courier.manage',
    'support.view',
    'support.create',
    'support.manage',
    'coupons.view',
    'coupons.manage',
    'reports.view',
    'reports.export',
  ],
  sales_rep: [
    'dashboard.view',
    'dashboard.widget.orders',
    'dashboard.widget.leads',
    'dashboard.widget.team',
    'companies.view',
    'leads.view',
    'leads.create',
    'leads.convert',
    'orders.view',
    'orders.create',
    'orders.confirm',
    'incentive.view',
    'attendance.self',
    'leave.self',
    'payroll.self',
    'tasks.view',
    'tasks.create',
    'activities.view',
    'activities.create',
    'activities.edit',
    'inventory.view',
    'courier.view',
    'support.view',
    'support.create',
    'coupons.view',
  ],
  marketing_head: [
    'dashboard.view',
    'dashboard.widget.leads',
    'dashboard.widget.marketing',
    'leads.view',
    'leads.create',
    'leads.assign',
    'leads.export',
    'contacts.view',
    'contacts.create',
    'campaigns.view',
    'campaigns.create',
    'campaigns.edit',
    'campaigns.manage_budget',
    'attendance.self',
    'leave.self',
    'payroll.self',
    'activities.view',
    'activities.create',
    'activities.edit',
    'reports.view',
    'reports.export',
    'tasks.view',
    'tasks.create',
  ],
  support_agent: [
    'dashboard.view',
    'dashboard.widget.orders',
    'contacts.view',
    'contacts.edit',
    'orders.view',
    'orders.cancel',
    'attendance.self',
    'leave.self',
    'payroll.self',
    'tasks.view',
    'tasks.create',
    'activities.view',
    'activities.create',
    'activities.edit',
    'inventory.view',
    'support.view',
    'support.create',
    'support.manage',
  ],
  finance: [
    'dashboard.view',
    'dashboard.widget.revenue',
    'dashboard.widget.orders',
    'orders.view',
    'orders.export',
    'inventory.view',
    'accounting.view',
    'accounting.create',
    'accounting.edit',
    'accounting.export',
    'accounting.manage',
    'reports.view',
    'reports.export',
    'incentive.view',
    'attendance.self',
    'attendance.view',
    'leave.self',
    'leave.view',
    'payroll.self',
    'payroll.view',
    'payroll.manage',
    'tasks.view',
  ],
  viewer: [
    'dashboard.view',
    'reports.view',
    'attendance.self',
    'leave.self',
    'payroll.self',
  ],
};

export function getPermissionsForRole(role: UserRole): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}

function normalizePermissionList(values: readonly string[] | undefined): Permission[] {
  if (!values?.length) {
    return [];
  }

  return values.filter(isValidPermission);
}

function stripPlatformOnly(permissions: readonly Permission[], role: UserRole): Permission[] {
  if (role === 'super_admin') {
    return [...permissions];
  }
  return permissions.filter((p) => !isPlatformOnlyPermission(p));
}

/**
 * Effective permissions: (customRole | presetRole) ∪ grants − denies
 * Platform access is never granted via tenant roles/grants — only super_admin.
 * org_admin always keeps the full tenant catalog so a stale custom-role
 * snapshot cannot drop new permissions (e.g. brand.*).
 */
export function resolveUserPermissions(user: UserPermissionInput): Permission[] {
  const roleBase = getPermissionsForRole(user.role);
  const customBase = user.customRolePermissions?.length
    ? [...user.customRolePermissions]
    : [];

  const mergedBase =
    user.role === 'org_admin'
      ? [...new Set<Permission>([...roleBase, ...customBase])]
      : customBase.length
        ? customBase
        : roleBase;

  const base = stripPlatformOnly(mergedBase, user.role);

  const grants = stripPlatformOnly(
    normalizePermissionList([
      ...(user.permissionGrants ?? []),
      ...(user.permissions ?? []),
    ]),
    user.role,
  );
  const denies = new Set(normalizePermissionList(user.permissionDenies));

  const effective = new Set<Permission>(base);
  for (const grant of grants) {
    effective.add(grant);
  }
  applyHrPermissionImplications(effective);
  for (const deny of denies) {
    effective.delete(deny);
  }

  return [...effective];
}

export function hasPermission(
  userPermissions: readonly Permission[],
  required: Permission | Permission[],
  match: 'any' | 'all' = 'any',
): boolean {
  const requiredList = Array.isArray(required) ? required : [required];

  if (match === 'all') {
    return requiredList.every((permission) => userPermissions.includes(permission));
  }

  return requiredList.some((permission) => userPermissions.includes(permission));
}

/**
 * Production HR model:
 * - *.self = employee self-service (own data only)
 * - *.view / *.manage = HR / manager org scope
 * Implications keep stale custom roles and HR roles working without a DB migration.
 */
export function applyHrPermissionImplications(
  effective: Set<Permission>,
): Set<Permission> {
  // HR view/manage always includes self-service for the same module.
  if (effective.has('attendance.view') || effective.has('attendance.manage')) {
    effective.add('attendance.self');
  }
  if (effective.has('leave.view') || effective.has('leave.manage')) {
    effective.add('leave.self');
  }
  if (effective.has('payroll.view') || effective.has('payroll.manage')) {
    effective.add('payroll.self');
  }
  // Manage implies view.
  if (effective.has('attendance.manage')) {
    effective.add('attendance.view');
  }
  if (effective.has('leave.manage')) {
    effective.add('leave.view');
  }
  if (effective.has('payroll.manage')) {
    effective.add('payroll.view');
  }
  // Authenticated CRM users with dashboard access get employee self-service
  // unless explicitly denied (legacy custom roles without *.self grants).
  if (effective.has('dashboard.view')) {
    effective.add('attendance.self');
    effective.add('leave.self');
    effective.add('payroll.self');
  }
  return effective;
}

export function hasAllTenantPermissions(userPermissions: readonly Permission[]): boolean {
  return TENANT_PERMISSIONS.every((p) => userPermissions.includes(p));
}
