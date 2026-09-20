import type { Permission } from '@laam/types';
import {
  BarChart3,
  Briefcase,
  CheckSquare,
  LayoutDashboard,
  Megaphone,
  Package,
  Settings,
  Shield,
  ShoppingCart,
  Users,
  Wallet,
} from 'lucide-react';

import type { UniversalNavGroup } from '@/features/navigation/types/universal-nav';
import { getNavBadgeCounts } from '@/features/navigation/api/nav-badges-api';
import { getNavPurchaseSegments } from '@/features/customers/data/purchase-segments-store';
import { buildOrdersNav } from '@/features/orders/config/build-orders-nav';

const pv = (...perms: Permission[]) => perms;
const acc = pv('accounting.view');

/** Full app navigation — filtered by effective user permissions. Badges via navBadgesApi. */
export function getUniversalNavRegistry(): UniversalNavGroup[] {
  const badges = getNavBadgeCounts();

  return [
    {
      id: 'main',
      label: 'Main',
      items: [
        {
          id: 'dashboard',
          title: 'Dashboard',
          icon: LayoutDashboard,
          url: '/dashboard',
          permissions: pv('dashboard.view'),
        },
      ],
    },
    {
      id: 'sales',
      label: 'Sales',
      items: [
        {
          id: 'orders',
          title: 'Orders',
          icon: ShoppingCart,
          permissions: pv('orders.view'),
          children: buildOrdersNav().map((queue) => ({
            id: queue.id,
            title: queue.title,
            url: queue.url,
            permissions: queue.permissions,
            badge: queue.badge,
            children: queue.children?.map((child) => ({
              id: child.id,
              title: child.title,
              url: child.url,
              permissions: child.permissions,
              badge: child.badge,
            })),
          })),
        },
        {
          id: 'people',
          title: 'People',
          icon: Users,
          permissions: ['leads.view', 'companies.view', 'contacts.view'],
          children: [
            {
              id: 'leads',
              title: 'Leads',
              url: '/dashboard/leads',
              permissions: pv('leads.view'),
            },
            {
              id: 'customers',
              title: 'All Customers',
              url: '/dashboard/customers',
              permissions: pv('companies.view'),
              children: getNavPurchaseSegments().map((segment) => ({
                id: `customers-${segment.slug}`,
                title: segment.label,
                url: `/dashboard/customers?segment=${encodeURIComponent(segment.slug)}`,
                permissions: pv('companies.view'),
              })),
            },
            {
              id: 'contacts',
              title: 'Suppliers & partners',
              url: '/dashboard/contacts?segment=supplier',
              permissions: pv('contacts.view'),
            },
          ],
        },
        {
          id: 'marketing',
          title: 'Marketing',
          icon: Megaphone,
          permissions: ['campaigns.view', 'reports.view'],
          children: [
            {
              id: 'campaigns-active',
              title: 'Campaigns',
              url: '/dashboard/campaigns',
              permissions: pv('campaigns.view'),
            },
            {
              id: 'campaigns-budget',
              title: 'Ad budget',
              url: '/dashboard/campaigns?tab=budget',
              permissions: pv('campaigns.manage_budget'),
            },
            {
              id: 'campaigns-landing',
              title: 'Landing pages',
              url: '/dashboard/campaigns?tab=landing',
              permissions: pv('campaigns.edit'),
            },
            {
              id: 'campaign-roi',
              title: 'Campaign ROI',
              url: '/dashboard/reports?view=campaign',
              permissions: pv('reports.view'),
            },
            {
              id: 'lead-sources',
              title: 'Lead sources',
              url: '/dashboard/reports?view=sources',
              permissions: pv('reports.view'),
            },
          ],
        },
      ],
    },
    {
      id: 'operations',
      label: 'Operations',
      items: [
        {
          id: 'inventory',
          title: 'Inventory',
          icon: Package,
          permissions: pv('inventory.view'),
          children: [
            {
              id: 'inv-reports',
              title: 'Reports',
              url: '/dashboard/inventory/reports',
              permissions: pv('inventory.view'),
            },
            {
              id: 'inv-stock-movements',
              title: 'Stock ledger',
              url: '/dashboard/inventory/stock-movements',
              permissions: pv('inventory.view'),
            },
            {
              id: 'inv-warehouses',
              title: 'Warehouses',
              url: '/dashboard/inventory/warehouses',
              permissions: pv('inventory.view', 'inventory.warehouses'),
            },
            {
              id: 'inv-reconciliation',
              title: 'Reconciliation',
              url: '/dashboard/inventory/reconciliation',
              permissions: pv('inventory.view'),
            },
            {
              id: 'inv-products',
              title: 'Products',
              url: '/dashboard/inventory/products',
              permissions: pv('inventory.view'),
              badge: badges.lowStock,
            },
            {
              id: 'inv-brands',
              title: 'Brands',
              url: '/dashboard/inventory/brands',
              permissions: pv('inventory.view'),
            },
            {
              id: 'inv-suppliers',
              title: 'Suppliers',
              url: '/dashboard/inventory/suppliers',
              permissions: pv('inventory.view'),
            },
            {
              id: 'inv-purchase',
              title: 'Purchase',
              url: '/dashboard/inventory/purchase',
              permissions: pv('inventory.purchase'),
            },
            {
              id: 'inv-returns',
              title: 'Purchase returns',
              url: '/dashboard/inventory/purchase-returns',
              permissions: pv('inventory.purchase'),
            },
            {
              id: 'inv-adjustment',
              title: 'Stock adjustment',
              url: '/dashboard/inventory/adjustment',
              permissions: pv('inventory.adjust'),
            },
            {
              id: 'inv-mixer',
              title: 'Mixer / production',
              url: '/dashboard/inventory/mixer',
              permissions: pv('inventory.view', 'inventory.mixer'),
            },
          ],
        },
        {
          id: 'accounting',
          title: 'Accounting',
          icon: Wallet,
          permissions: acc,
          children: [
            {
              id: 'acc-overview',
              title: 'Overview',
              url: '/dashboard/accounting/overview',
              permissions: acc,
            },
            {
              id: 'acc-income',
              title: 'Income',
              url: '/dashboard/accounting/income',
              permissions: acc,
            },
            {
              id: 'acc-expenses',
              title: 'Expenses',
              url: '/dashboard/accounting/expenses',
              permissions: acc,
            },
            {
              id: 'acc-ledger',
              title: 'Ledger',
              url: '/dashboard/accounting/ledger',
              permissions: acc,
            },
            {
              id: 'acc-receivables',
              title: 'Receivables',
              url: '/dashboard/accounting/receivables',
              permissions: acc,
              badge: badges.receivables,
            },
            {
              id: 'acc-payables',
              title: 'Payables',
              url: '/dashboard/accounting/payables',
              permissions: acc,
            },
            {
              id: 'acc-cash',
              title: 'Cash & bank',
              url: '/dashboard/accounting/cash-bank',
              permissions: acc,
            },
            {
              id: 'acc-coa',
              title: 'Chart of accounts',
              url: '/dashboard/accounting/chart-of-accounts',
              permissions: pv('accounting.manage'),
            },
            {
              id: 'acc-pnl',
              title: 'Profit & loss',
              url: '/dashboard/accounting/profit-loss',
              permissions: acc,
            },
            {
              id: 'acc-bs',
              title: 'Balance sheet',
              url: '/dashboard/accounting/balance-sheet',
              permissions: acc,
            },
          ],
        },
        {
          id: 'work',
          title: 'Work',
          icon: CheckSquare,
          permissions: [
            'activities.view',
            'tasks.view',
            'settings.manage',
            'knowledge.view',
            'dashboard.view',
            'courier.view',
            'support.view',
            'coupons.view',
            'notifications.view',
          ],
          children: [
            {
              id: 'activities',
              title: 'Follow ups',
              url: '/dashboard/followups',
              permissions: pv('activities.view'),
              badge: badges.followups,
            },
            {
              id: 'notifications',
              title: 'Notifications',
              url: '/dashboard/notifications',
              permissions: pv('notifications.view'),
            },
            {
              id: 'tasks',
              title: 'Tasks',
              url: '/dashboard/tasks',
              permissions: pv('tasks.view'),
              badge: badges.tasks,
            },
            {
              id: 'calendar',
              title: 'Calendar',
              url: '/dashboard/calendar',
              permissions: ['activities.view', 'tasks.view'],
            },
            {
              id: 'automations',
              title: 'Automations',
              url: '/dashboard/automations',
              permissions: pv('settings.manage'),
            },
            {
              id: 'knowledge',
              title: 'Knowledge base',
              url: '/dashboard/knowledge',
              permissions: pv('knowledge.view'),
            },
            {
              id: 'courier',
              title: 'Courier Dashboard',
              url: '/dashboard/courier',
              permissions: pv('courier.view'),
              badge: badges.courier,
            },
            {
              id: 'support',
              title: 'Support',
              url: '/dashboard/support',
              permissions: pv('support.view'),
              badge: badges.support,
            },
            {
              id: 'coupons',
              title: 'Coupons',
              url: '/dashboard/coupons',
              permissions: pv('coupons.view'),
            },
          ],
        },
        {
          id: 'hrm',
          title: 'HRM & Payroll',
          icon: Briefcase,
          permissions: [
            'attendance.self',
            'attendance.view',
            'attendance.manage',
            'leave.self',
            'leave.view',
            'leave.manage',
            'payroll.self',
            'payroll.view',
            'payroll.manage',
            'incentive.view',
            'settings.manage',
          ],
          children: [
            {
              id: 'hr-employees',
              title: 'Employees',
              url: '/dashboard/hr/employees',
              permissions: [
                'attendance.view',
                'attendance.manage',
                'settings.manage',
              ],
            },
            {
              id: 'hr-attendance',
              title: 'Attendance',
              url: '/dashboard/hr/attendance',
              permissions: [
                'attendance.view',
                'attendance.manage',
                'settings.manage',
              ],
              badge: badges.attendance,
            },
            {
              id: 'hr-roster',
              title: 'Roster',
              url: '/dashboard/hr/roster',
              permissions: [
                'attendance.view',
                'attendance.manage',
                'settings.manage',
              ],
            },
            {
              id: 'hr-leave',
              title: 'Leave',
              url: '/dashboard/hr/leave',
              permissions: ['leave.view', 'leave.manage'],
              badge: badges.leave,
            },
            {
              id: 'hr-payroll',
              title: 'Payroll',
              url: '/dashboard/hr/payroll',
              permissions: [
                'payroll.view',
                'payroll.manage',
                'attendance.manage',
              ],
            },
            {
              id: 'hr-staff-purchases',
              title: 'Staff purchases',
              url: '/dashboard/hr/staff-purchases',
              permissions: [
                'payroll.view',
                'payroll.manage',
                'attendance.manage',
              ],
            },
            {
              id: 'incentive',
              title: 'Incentive & KPI',
              url: '/dashboard/incentive',
              permissions: pv('incentive.view'),
            },
            {
              id: 'my-attendance',
              title: 'My attendance',
              url: '/dashboard/hr/my-attendance',
              permissions: ['attendance.self'],
            },
            {
              id: 'my-roster',
              title: 'My roster',
              url: '/dashboard/hr/my-roster',
              permissions: ['attendance.self'],
            },
            {
              id: 'my-leave',
              title: 'My leave',
              url: '/dashboard/hr/my-leave',
              permissions: ['leave.self'],
            },
            {
              id: 'my-payslip',
              title: 'My payslip',
              url: '/dashboard/hr/my-payslip',
              permissions: ['payroll.self'],
            },
          ],
        },
      ],
    },
    {
      id: 'insights',
      label: 'Insights',
      items: [
        {
          id: 'reports',
          title: 'Reports',
          icon: BarChart3,
          permissions: pv('reports.view'),
          children: [
            {
              id: 'reports-summary',
              title: 'Summary',
              url: '/dashboard/reports?view=summary',
              permissions: pv('reports.view'),
            },
            {
              id: 'reports-sales',
              title: 'Sales',
              url: '/dashboard/reports?view=sales',
              permissions: pv('reports.view'),
            },
            {
              id: 'reports-product',
              title: 'Products',
              url: '/dashboard/reports?view=product-sales',
              permissions: pv('reports.view'),
            },
            {
              id: 'reports-agents',
              title: 'Team performance',
              url: '/dashboard/reports?view=agents',
              permissions: pv('reports.view'),
            },
            {
              id: 'reports-meta',
              title: 'Marketing',
              url: '/dashboard/reports?view=marketing',
              permissions: pv('reports.view'),
            },
            {
              id: 'team-targets',
              title: 'Team targets',
              url: '/dashboard/reports?view=team-targets',
              permissions: pv('reports.view'),
            },
          ],
        },
      ],
    },
    {
      id: 'administration',
      label: 'Administration',
      items: [
        {
          id: 'settings',
          title: 'Settings',
          icon: Settings,
          permissions: [
            'settings.view',
            'settings.manage',
            'users.view',
            'users.manage',
            'roles.view',
            'roles.manage',
            'billing.view',
            'security.view',
            'recycle.view',
            'inventory.view',
            'inventory.create',
            'inventory.edit',
          ],
          children: [
            {
              id: 'settings-home',
              title: 'General',
              url: '/dashboard/settings',
              permissions: ['settings.view', 'settings.manage'],
            },
            {
              id: 'settings-org',
              title: 'Organization',
              url: '/dashboard/settings/organization',
              permissions: pv('settings.view'),
            },
            {
              id: 'settings-dashboard-layout',
              title: 'Dashboard layout',
              url: '/dashboard/settings/dashboard-layout',
              permissions: pv('settings.manage'),
            },
            {
              id: 'settings-brand',
              title: 'Brand',
              url: '/dashboard/settings/brand',
              permissions: ['brand.view', 'brand.manage', 'settings.manage'],
            },
            {
              id: 'settings-integrations',
              title: 'Integrations',
              url: '/dashboard/settings/integrations',
              permissions: pv('settings.manage'),
            },
            {
              id: 'settings-attendance',
              title: 'Attendance setup',
              url: '/dashboard/settings/attendance',
              permissions: ['attendance.manage', 'settings.manage'],
            },
            {
              id: 'settings-leave',
              title: 'Leave & holidays',
              url: '/dashboard/settings/leave',
              permissions: ['leave.manage'],
            },
            {
              id: 'settings-categories',
              title: 'Categories',
              url: '/dashboard/settings/categories',
              permissions: ['settings.manage', 'inventory.view', 'inventory.create', 'inventory.edit'],
            },
            {
              id: 'settings-order-statuses',
              title: 'Order statuses',
              url: '/dashboard/settings/order-statuses',
              permissions: pv('settings.manage'),
            },
            {
              id: 'settings-customer-statuses',
              title: 'Customer statuses',
              url: '/dashboard/settings/customer-statuses',
              permissions: ['settings.manage', 'companies.edit'],
            },
            {
              id: 'settings-customer-purchase-segments',
              title: 'Purchase segments',
              url: '/dashboard/settings/customer-purchase-segments',
              permissions: ['settings.manage', 'companies.edit'],
            },
            {
              id: 'settings-order-form-options',
              title: 'Order form options',
              url: '/dashboard/settings/order-form-options',
              permissions: pv('settings.manage', 'orders.create'),
            },
            {
              id: 'settings-assignment-routing',
              title: 'Assignment routing',
              url: '/dashboard/settings/assignment-routing',
              permissions: pv('settings.manage', 'orders.assign'),
            },
            {
              id: 'settings-sms',
              title: 'SMS templates',
              url: '/dashboard/settings/sms-templates',
              permissions: pv('settings.manage'),
            },
            {
              id: 'users',
              title: 'Users',
              url: '/dashboard/users?view=team',
              permissions: ['users.view', 'users.manage', 'users.invite'],
            },
            {
              id: 'roles',
              title: 'Roles & permissions',
              url: '/dashboard/settings/roles',
              permissions: ['roles.view', 'roles.manage'],
            },
            {
              id: 'billing',
              title: 'Billing',
              url: '/dashboard/billing',
              permissions: pv('billing.view'),
            },
            {
              id: 'security',
              title: 'Blocked list',
              url: '/dashboard/security/blocked',
              permissions: pv('security.view'),
              badge: badges.blocked,
            },
            {
              id: 'data-import',
              title: 'Bulk import',
              url: '/dashboard/settings/import',
              permissions: pv('settings.manage'),
            },
            {
              id: 'recycle',
              title: 'Recycle bin',
              url: '/dashboard/recycle-bin',
              permissions: pv('recycle.view'),
            },
          ],
        },
      ],
    },
    {
      id: 'platform',
      label: 'Platform',
      items: [
        {
          id: 'platform',
          title: 'Platform',
          icon: Shield,
          permissions: pv('platform.view'),
          children: [
            {
              id: 'platform-home',
              title: 'Overview',
              url: '/dashboard/platform',
              permissions: pv('platform.view'),
            },
            {
              id: 'platform-brand',
              title: 'Brand',
              url: '/dashboard/platform/brand',
              permissions: ['platform.view', 'platform.manage'],
            },
            {
              id: 'orgs-all',
              title: 'All tenants',
              url: '/dashboard/platform?tab=tenants',
              permissions: pv('platform.view'),
            },
            {
              id: 'orgs-onboard',
              title: 'Onboarding',
              url: '/dashboard/platform?tab=onboarding',
              permissions: pv('platform.manage'),
            },
            {
              id: 'health-overview',
              title: 'System health',
              url: '/dashboard/platform?tab=health',
              permissions: pv('platform.view'),
            },
            {
              id: 'health-api',
              title: 'API gateway',
              url: '/dashboard/platform?tab=api',
              permissions: pv('platform.manage'),
            },
            {
              id: 'subs-plans',
              title: 'Plans',
              url: '/dashboard/platform?tab=plans',
              permissions: pv('platform.manage'),
            },
            {
              id: 'subs-billing',
              title: 'Subscriptions',
              url: '/dashboard/platform?tab=billing',
              permissions: pv('platform.manage'),
            },
          ],
        },
      ],
    },
  ];
}

/** @deprecated Prefer getUniversalNavRegistry() for fresh badges */
export const UNIVERSAL_NAV_REGISTRY = getUniversalNavRegistry();
